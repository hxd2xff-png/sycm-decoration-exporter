var minipageConfig={num:0};
minipageConfig.timer=setInterval(()=>{
    if(window.miniMod&&(typeof(jQuery)!='undefined')){
        try{
        window.GmCrxVersion = "3.5.0";
        window.haveGmCrx = true;
        console.log("插件加载成功， 版本:"+window.GmCrxVersion+"------------------------------");
        window.miniMod.init();$("body").append("<div id='rjkj_initEnd_event' style='display:none'></div>")
    }catch(e){console.log(e)};
    clearInterval(minipageConfig.timer)
    }else{

    }
    minipageConfig.num+=1;
    if(minipageConfig.num>100){
        console.log('插件加载失败，尝试刷新重新加载--------');
        clearInterval(minipageConfig.timer)
    }
},100)